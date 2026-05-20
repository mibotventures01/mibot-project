# Create a new file or a new section
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from .. import models, database, schemas

# We use a unique prefix to keep it separate
router = APIRouter(prefix="/ai-deployment", tags=["AI Allocation"])

@router.get("/client/{client_id}", response_model=List[schemas.AIAllocationOut])
def get_client_allocations(client_id: int, db: Session = Depends(database.get_db)):
    """Fetch active AI links without touching the Anomaly logs."""
    return db.query(models.AIAllocation)\
             .options(joinedload(models.AIAllocation.model))\
             .filter(models.AIAllocation.client_id == client_id).all()

@router.post("/link")
def link_model_to_robot(payload: schemas.AIAllocationCreate, db: Session = Depends(database.get_db)):
    # Logic to create the link...
    new_link = models.AIAllocation(**payload.dict())
    db.add(new_link)
    db.commit()
    return {"message": "Neural link established"}

@router.delete("/sever/{allocation_id}")
def sever_link(allocation_id: int, db: Session = Depends(database.get_db)):
    # Logic to delete the link...
    db_link = db.query(models.AIAllocation).filter(models.AIAllocation.id == allocation_id).first()
    if not db_link:
        raise HTTPException(status_code=404, detail="Link not found")
    db.delete(db_link)
    db.commit()
    return {"message": "Neural link severed"}